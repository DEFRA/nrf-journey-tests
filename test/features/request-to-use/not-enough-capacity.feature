@regression @changes-edp-capacity
Feature: Capacity check on continuing from the review and amend quote details page

  # 15,780 housing units is the most a quote can have and all of the EDP's
  # capacity, so once any commitment certificate holds capacity a quote that
  # size cannot fit
  Scenario: Continuing with more housing units than the EDP has left shows the not enough capacity page
    Given I have created a quote for Nature Restoration Levy
    And I am on the review and amend quote details page for my quote
    And I have submitted my request to use the levy
    And the EDP can commit to 15780 housing units
    And I have created another quote for Nature Restoration Levy with 15780 housing units
    And I am on the review and amend quote details page for my quote
    When I continue
    Then I should be taken to "/request-to-use/not-enough-capacity"
    And I should see the "Not enough capacity remaining" heading
