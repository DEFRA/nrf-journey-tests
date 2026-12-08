@admin @local-stack
Feature: SSCL file exchange admin page

  The admin page sends a test file to SSCL through the backend. Locally the
  fake SSCL stands in for SSCL, so this runs only against the local stack.

  Scenario: The test file is sent, and the fake SSCL's reply is received
    Given the fake SSCL has no fault set and no replies waiting
    When I open the SSCL file exchange page in the admin app
    And I send the SSCL test file
    Then I should see a banner saying the test file was sent to SSCL
    And the fake SSCL should have accepted that file and replied
    When I send the SSCL test file
    Then I should see a banner saying the test file was sent to SSCL
    And the fake SSCL's reply should have been received and verified
